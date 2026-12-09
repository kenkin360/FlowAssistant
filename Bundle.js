var Bundle=Function.extend(Function, function () {
	var _=this(Bundle);
	Bundle=_[Bundle];

	function Bundle() {
		_['base'].apply(this, arguments);
	}

	Bundle.SourceUrl=function (path) {
		return `https://esm.sh/gh/kenkin360/FlowAssistant/${path}?raw`;
	};

	Bundle.LoadAsync=async function(modules, hostUrl, onProgress) {
		let loaded={};
		let completed=2;
		let total=Bundle.Config.length+2;
		for (let i=Bundle.Config.length; 0<i--; ) {
			let [name, url]=Bundle.Config[i];
			let progress={Key:name, File:url.split(/[?#]/)[0].split('/').pop(), Completed:completed, Total:total, Value:null, Error:null};
			onProgress?.(progress);
			await modules.InstallAsync({name:name, source:url});
			loaded[name]=modules.Get(name);
			onProgress?.({...progress, Completed:++completed, Value:loaded[name]});
		}
		await Bundle.RegisterSourcesAsync(hostUrl);
		return loaded;
	};

	Bundle.RegisterSourcesAsync=async function(hostUrl) {
		try {
			let sources=await SourceHelper.Parse(hostUrl);
			for (let [name, source] of sources) {
				if ((name==='Resource')||(name.split('/').at(-1)==='Resource.js')) {
					Resource.Module.Default.SetSource(source);
				}
				else {
					Resource.Module.Default.AddSource(name, source);
				}
			}
		}
		catch (error) {
			ThrowHelper.Report(error, 'Unable to read compiled source:');
		}
	};

	Bundle.Config=[
		['Workspace', Bundle.SourceUrl('views/Workspace.js')]
		, ['ViewBase', Bundle.SourceUrl('views/ViewBase.js')]
		, ['DisplayText', Bundle.SourceUrl('DisplayText.js')]
		, ['Conversation', Bundle.SourceUrl('Conversation.js')]
		, ['HtmlNode', 'https://esm.sh/gh/kenkin360/FlowerX/HtmlNode.js?raw']
		, ['Modal', 'https://esm.sh/gh/kenkin360/FlowerX/Modal.js?raw']
		, ['ImageService', Bundle.SourceUrl('ImageService.js')]
		, ['VideoService', Bundle.SourceUrl('VideoService.js')]
		, ['Message', Bundle.SourceUrl('models/Message.js')]
		, ['Media', Bundle.SourceUrl('models/Media.js')]
		, ['ImageGenerationRequest', Bundle.SourceUrl('models/ImageGenerationRequest.js')]
		, ['Assistant2', Bundle.SourceUrl('Assistant2.js')]
		, ['Assistant3', Bundle.SourceUrl('Assistant3.js')]
		, ['CognitiveMemo', Bundle.SourceUrl('CognitiveMemo.js')]
		, ['Assistant', Bundle.SourceUrl('Assistant.js')]
		, ['Participant', Bundle.SourceUrl('Participant.js')]
		, ['Dimensions', Bundle.SourceUrl('models/Dimensions.js')]
		, ['cv', 'https://esm.sh/gh/TechStark/opencv-js/dist/opencv.js?raw']
		, ['SourceHelper', Bundle.SourceUrl('SourceHelper.js')]
		, ['ThrowHelper', Bundle.SourceUrl('ThrowHelper.js')]
		, ['Diagnostics', Bundle.SourceUrl('views/Diagnostics.js')]
	];
});
