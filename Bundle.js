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
		let modules=Bundle.Load;
		let total=modules.length+2;
		let completed=2;
		onProgress?.({Key:'Bundle', File:'Bundle.js', Completed:completed, Total:total, Value:null, Error:null});
		for (let i=modules.length; i-->0; ) {
			let [key,path]=modules[i] instanceof Object?Object.entries(modules[i])[0]:[null,modules[i]];
			let file=(path.split(/[?#]/)[0]).split('/').pop();
			key=key??file.slice(0,-3);
			let url=Bundle.SourceUrl(path);
			let progress={Key:key, File:file, Completed:completed, Total:total, Value:null, Error:null};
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
		(ThrowHelper.Throw).call(Debugger.Default, error);
	};

	Bundle.PrepareSourcesAsync=function (sources) {
		return Promise.all(sources.map(async ({name, url}) => {
			try {
				let response=await fetch(url);
				if (false===response.ok) {
					throw new Error(`Unable to read ${name} (HTTP ${response.status}).`);
				}
				((Resource.Module).Default).AddSource(name, await response.blob());
			}
			catch (error) {
				(ThrowHelper.Log).call(Debugger.Default, error);
			}
		}));
	};

	Bundle.SourceUrl=function (path) {
		return /^[a-z][a-z\d+.-]*:/i.test(path)?path:`https://esm.sh/gh/kenkin360/FlowAssistant/${path}?raw`;
	};

	Bundle.Core=[
		'SourceHelper.js'
		, 'ThrowHelper.js'
		, 'Debugger.js'
	];

	Bundle.Domain=[
		'Conversation.js'
		, 'models/Message.js'
		, 'Assistant.js'
		, 'Participant.js'
		, 'Artwork.js'
		, 'ImageService.js'
		, 'VideoService.js'
		, 'models/Media.js'
		, 'models/ImageGenerationRequest.js'
		, 'models/Dimensions.js'
		, {cv:'https://esm.sh/gh/TechStark/opencv-js/dist/opencv.js?raw'}
	];

	Bundle.Views=[
		'views/Workspace.js'
		, 'views/Editor.js'
		, 'views/Dialogue.js'
		, 'views/ViewBase.js'
		, 'https://esm.sh/gh/kenkin360/FlowerX/HtmlNode.js?raw'
		, 'views/Modal.js'
		, 'views/Diagnostics.js'
		, 'DisplayText.js'
	];

	Bundle.Extensions=[
		'extensions/ExecuteScript.js'
		, 'extensions/DrawRectangle.js'
		, 'extensions/TestFlow.js'
		, 'extensions/Upscale.js'
	];

	Bundle.Load=[...Bundle.Views, ...Bundle.Domain, ...Bundle.Core];
});
