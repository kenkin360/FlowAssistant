var Bundle=Function.extend(Function, function () {
	var _=this(Bundle);
	Bundle=_[Bundle];

	function Bundle() {
		_['base'].apply(this, arguments);
	}

	Bundle.HandleGlobalQuirks=async function (module) {
		let value=module.GetValue();
		if (value instanceof Promise) {
			value=await value;
			(TypeLoader.Default).Register(module.GetName(), value);
		}
		return value;
	};

	Bundle.LoadAsync=async function (onProgress) {
		let loaded={};
		let total=(Bundle.Config).length+2;
		let completed=2;
		for (let i=(Bundle.Config).length; i-->0; ) {
			let [key, url]=(Bundle.Config)[i];
			let progress={Key: key, File: (url.split(/[?#]/)[0]).split('/').pop(), Completed: completed, Total: total, Value: null, Error: null};
			onProgress?.(progress);
			try {
				let module=await (TypeLoader.Default).Install({name:key, url:url});
				let value=await Bundle.HandleGlobalQuirks(module);
				loaded[key]=value;
				completed++;
				onProgress?.({...progress, Completed: completed, Value: value});
			}
			catch (error) {
				onProgress?.({...progress, Error: error});
				Bundle.ThrowLoadError(error);
			}
		}
		return loaded;
	};

	Bundle.ThrowLoadError=function (error) {
		if (typeof ThrowHelper==='undefined') {
			throw error;
		}
		ThrowHelper.Throw(error);
	};

	Bundle.PrepareSourcesAsync=function () {
		return Promise.all((Bundle.Extensions).map(async name => {
			try {
				let response=await fetch(Bundle.SourceUrl(`extensions/${name}.js`));
				if (false===response.ok) {
					throw new Error(`Unable to read ${name} (HTTP ${response.status}).`);
				}
				((Resource.Module).Default).AddSource(name, await response.blob());
			}
			catch (error) {
				ThrowHelper.Report(error, `Unable to prepare ${name}:`);
			}
		}));
	};

	Bundle.InstallExtensionAsync=async function (name) {
		if (false===(Bundle.Extensions).includes(name)) {
			return;
		}
		let pending=Bundle.PendingExtensions;
		if (undefined===pending[name]) {
			let resources=(Resource.Module).Default;
			let prepared=(resources.GetInstances()).findLast(x => !((x.GetName()!==name)||x.IsLoaded()));
			let args=undefined===prepared?{name:name, url:Bundle.SourceUrl(`extensions/${name}.js`)}:{name:name, source:prepared.GetSource()};
			pending[name]=(TypeLoader.Default).Install(args).then(x => x.GetValue()).finally(() => {
				delete pending[name];
			});
		}
		return pending[name];
	};

	Bundle.SourceUrl=function (path) {
		return `https://esm.sh/gh/kenkin360/FlowAssistant/${path}?raw`;
	};

	Bundle.Extensions=['DrawRectangle', 'Upscale', 'ExecuteScript'];
	Bundle.PendingExtensions=Object.create(null);

	Bundle.Config=[
		['Workspace', Bundle.SourceUrl('views/Workspace.js')]
		, ['Editor', Bundle.SourceUrl('views/Editor.js')]
		, ['Dialogue', Bundle.SourceUrl('views/Dialogue.js')]
		, ['ViewBase', Bundle.SourceUrl('views/ViewBase.js')]
		, ['Artwork', Bundle.SourceUrl('Artwork.js')]
		, ['DisplayText', Bundle.SourceUrl('DisplayText.js')]
		, ['Conversation', Bundle.SourceUrl('Conversation.js')]
		, ['HtmlNode', 'https://esm.sh/gh/kenkin360/FlowerX/HtmlNode.js?raw']
		, ['Modal', Bundle.SourceUrl('views/Modal.js')]
		, ['ImageService', Bundle.SourceUrl('ImageService.js')]
		, ['VideoService', Bundle.SourceUrl('VideoService.js')]
		, ['Message', Bundle.SourceUrl('models/Message.js')]
		, ['Media', Bundle.SourceUrl('models/Media.js')]
		, ['ImageGenerationRequest', Bundle.SourceUrl('models/ImageGenerationRequest.js')]
		, ['Assistant', Bundle.SourceUrl('Assistant.js')]
		, ['Participant', Bundle.SourceUrl('Participant.js')]
		, ['Dimensions', Bundle.SourceUrl('models/Dimensions.js')]
		, ['cv', 'https://esm.sh/gh/TechStark/opencv-js/dist/opencv.js?raw']
		, ['SourceHelper', Bundle.SourceUrl('SourceHelper.js')]
		, ['ThrowHelper', Bundle.SourceUrl('ThrowHelper.js')]
		, ['Diagnostics', Bundle.SourceUrl('views/Diagnostics.js')]
		, ['Debugger', Bundle.SourceUrl('Debugger.js')]
	];
});
